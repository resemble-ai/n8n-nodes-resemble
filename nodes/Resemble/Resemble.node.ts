import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeOperationError, sleep } from 'n8n-workflow';

const DEFAULT_BASE_URL = 'https://app.resemble.ai/api/v2';
const TERMINAL_STATUSES = new Set(['completed', 'failed', 'error', 'cancelled', 'success']);

function itemOf(data: IDataObject): IDataObject {
	const item = data?.item;
	return item && typeof item === 'object' ? (item as IDataObject) : (data ?? {});
}

async function resembleRequest(
	ctx: IExecuteFunctions,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	extraHeaders?: IDataObject,
): Promise<IDataObject> {
	const credentials = await ctx.getCredentials('resembleApi');
	const baseUrl = ((credentials.baseUrl as string) || DEFAULT_BASE_URL).replace(/\/+$/, '');
	return (await ctx.helpers.httpRequestWithAuthentication.call(ctx, 'resembleApi', {
		method,
		url: `${baseUrl}/${path.replace(/^\/+/, '')}`,
		headers: { Accept: 'application/json', ...((extraHeaders as object) ?? {}) },
		body,
		json: true,
	})) as IDataObject;
}

function statusDone(data: IDataObject): boolean {
	return TERMINAL_STATUSES.has(String(itemOf(data).status ?? '').toLowerCase());
}

async function pollUntilTerminal(
	ctx: IExecuteFunctions,
	path: string,
	maxWaitSeconds: number,
	isDone: (data: IDataObject) => boolean = statusDone,
): Promise<IDataObject> {
	const wait = Math.max(1, maxWaitSeconds);
	const deadline = Date.now() + wait * 1000;
	let delay = 2000;
	let last = await resembleRequest(ctx, 'GET', path);
	for (;;) {
		if (isDone(last)) return last;
		if (Date.now() >= deadline) {
			throw new NodeOperationError(
				ctx.getNode(),
				`Resemble job did not complete within ${wait}s (GET ${path}). Increase Max Wait or use a callback URL.`,
			);
		}
		await sleep(delay);
		delay = Math.min(10000, delay + 1000);
		last = await resembleRequest(ctx, 'GET', path);
	}
}

export class Resemble implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Resemble AI',
		name: 'resemble',
		icon: 'file:resemble.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Detect deepfakes, analyze media intelligence, and apply or verify invisible watermarks with Resemble AI',
		defaults: {
			name: 'Resemble AI',
		},
		usableAsTool: true,
		inputs: ['main'],
		outputs: ['main'],
		credentials: [
			{
				name: 'resembleApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Detection', value: 'detection' },
					{ name: 'Intelligence', value: 'intelligence' },
					{ name: 'Watermark', value: 'watermark' },
				],
				default: 'detection',
			},

			// ----------------------------------
			//         detection
			// ----------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['detection'] } },
				options: [
					{
						name: 'Analyze Media',
						value: 'analyze',
						description: 'Submit media for deepfake detection and wait for the result',
						action: 'Analyze media for deepfakes',
					},
					{
						name: 'Get Result',
						value: 'get',
						description: 'Fetch a detection result by UUID',
						action: 'Get a detection result',
					},
					{
						name: 'Ask Question',
						value: 'ask',
						description: 'Ask a natural-language question about a completed detection',
						action: 'Ask a question about a detection',
					},
				],
				default: 'analyze',
			},
			{
				displayName: 'Media URL',
				name: 'url',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'https://example.com/media.mp3',
				description:
					'Public HTTPS URL of the audio, image, or video to analyze. The file must be reachable without authentication.',
				displayOptions: { show: { resource: ['detection'], operation: ['analyze'] } },
			},
			{
				displayName: 'Detection UUID',
				name: 'uuid',
				type: 'string',
				required: true,
				default: '',
				description: 'UUID of the detection job',
				displayOptions: { show: { resource: ['detection'], operation: ['get', 'ask'] } },
			},
			{
				displayName: 'Question',
				name: 'query',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'Which segments are most likely synthetic, and why?',
				description: 'Natural-language question grounded in the completed detection',
				displayOptions: { show: { resource: ['detection'], operation: ['ask'] } },
			},
			{
				displayName: 'Options',
				name: 'detectionOptions',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				displayOptions: { show: { resource: ['detection'], operation: ['analyze'] } },
				options: [
					{
						displayName: 'Audio Source Tracing',
						name: 'audioSourceTracing',
						type: 'boolean',
						default: false,
						description: 'Whether to trace which AI voice provider likely generated the audio',
					},
					{
						displayName: 'Callback URL',
						name: 'callbackUrl',
						type: 'string',
						default: '',
						description:
							'If set, Resemble POSTs the finished result to this URL and the node returns the submitted job immediately instead of waiting',
					},
					{
						displayName: 'Max Wait (Seconds)',
						name: 'maxWaitSeconds',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 600 },
						default: 120,
						description: 'How long to wait for the detection to complete before returning the latest state',
					},
					{
						displayName: 'Model Types',
						name: 'modelTypes',
						type: 'options',
						options: [
							{ name: 'Auto', value: 'auto' },
							{ name: 'Image', value: 'image' },
							{ name: 'Talking Head', value: 'talking_head' },
						],
						default: 'auto',
						description: 'Force a specific detection model family for visual media',
					},
					{
						displayName: 'Run Intelligence',
						name: 'runIntelligence',
						type: 'boolean',
						default: false,
						description: 'Whether to also run media intelligence on the same media',
					},
					{
						displayName: 'Use OOD Detector',
						name: 'useOodDetector',
						type: 'boolean',
						default: false,
						description: 'Whether to flag out-of-distribution media the models were not trained on',
					},
					{
						displayName: 'Use Reverse Search',
						name: 'useReverseSearch',
						type: 'boolean',
						default: false,
						description: 'Whether to use reverse search to find the media elsewhere online',
					},
					{
						displayName: 'Visualize',
						name: 'visualize',
						type: 'boolean',
						default: false,
						description: 'Whether to generate visual heatmaps of manipulated regions',
					},
					{
						displayName: 'Zero Retention Mode',
						name: 'zeroRetentionMode',
						type: 'boolean',
						default: false,
						description: 'Whether to delete the media immediately after analysis',
					},
				],
			},
			{
				displayName: 'Max Wait (Seconds)',
				name: 'askMaxWaitSeconds',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 600 },
				default: 120,
				description: 'How long to wait for the answer before returning the latest state',
				displayOptions: { show: { resource: ['detection'], operation: ['ask'] } },
			},

			// ----------------------------------
			//         intelligence
			// ----------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['intelligence'] } },
				options: [
					{
						name: 'Analyze Media',
						value: 'analyze',
						description:
							'Transcription, translation, speaker info, emotion, scene description, and misinformation signals',
						action: 'Analyze media intelligence',
					},
				],
				default: 'analyze',
			},
			{
				displayName: 'Media URL',
				name: 'url',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'https://example.com/media.mp4',
				description: 'Public HTTPS URL of the audio, image, or video to analyze',
				displayOptions: { show: { resource: ['intelligence'], operation: ['analyze'] } },
			},
			{
				displayName: 'Options',
				name: 'intelligenceOptions',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				displayOptions: { show: { resource: ['intelligence'], operation: ['analyze'] } },
				options: [
					{
						displayName: 'Structured JSON',
						name: 'structuredJson',
						type: 'boolean',
						default: true,
						description: 'Whether to return machine-readable structured JSON instead of prose',
					},
					{
						displayName: 'Media Type',
						name: 'mediaType',
						type: 'options',
						options: [
							{ name: 'Auto', value: 'auto' },
							{ name: 'Audio', value: 'audio' },
							{ name: 'Image', value: 'image' },
							{ name: 'Video', value: 'video' },
						],
						default: 'auto',
						description: 'Force the media type instead of auto-detecting it',
					},
					{
						displayName: 'Max Wait (Seconds)',
						name: 'maxWaitSeconds',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 600 },
						default: 120,
						description: 'How long to wait for the analysis to complete before returning the latest state',
					},
				],
			},

			// ----------------------------------
			//         watermark
			// ----------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['watermark'] } },
				options: [
					{
						name: 'Apply',
						value: 'apply',
						description: 'Embed an invisible provenance watermark into media',
						action: 'Apply a watermark',
					},
					{
						name: 'Check',
						value: 'check',
						description: 'Check whether media carries a Resemble watermark',
						action: 'Check for a watermark',
					},
				],
				default: 'check',
			},
			{
				displayName: 'Media URL',
				name: 'url',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'https://example.com/media.wav',
				description: 'Public HTTPS URL of the media',
				displayOptions: { show: { resource: ['watermark'] } },
			},
			{
				displayName: 'Options',
				name: 'watermarkOptions',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				displayOptions: { show: { resource: ['watermark'], operation: ['apply'] } },
				options: [
					{
						displayName: 'Strength',
						name: 'strength',
						type: 'number',
						typeOptions: { minValue: 0, maxValue: 1, numberPrecision: 2 },
						default: 0.5,
						description: 'Watermark strength between 0 and 1 — higher is more robust but less subtle',
					},
					{
						displayName: 'Custom Message',
						name: 'customMessage',
						type: 'string',
						default: '',
						description: 'Optional custom payload embedded in the watermark',
					},
					{
						displayName: 'Max Wait (Seconds)',
						name: 'maxWaitSeconds',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 600 },
						default: 120,
						description: 'How long to wait if the watermark job runs asynchronously',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;

		for (let i = 0; i < items.length; i++) {
			try {
				let result: IDataObject;

				if (resource === 'detection' && operation === 'analyze') {
					const url = this.getNodeParameter('url', i) as string;
					const options = this.getNodeParameter('detectionOptions', i, {}) as IDataObject;
					const body: IDataObject = { url };
					if (options.runIntelligence) body.intelligence = true;
					if (options.audioSourceTracing) body.audio_source_tracing = true;
					if (options.visualize) body.visualize = true;
					if (options.useReverseSearch) body.use_reverse_search = true;
					if (options.useOodDetector) body.use_ood_detector = true;
					if (options.zeroRetentionMode) body.zero_retention_mode = true;
					if (options.modelTypes && options.modelTypes !== 'auto') {
						body.model_types = options.modelTypes;
					}
					if (options.callbackUrl) body.callback_url = options.callbackUrl;

					const submitted = await resembleRequest(this, 'POST', '/detect', body);
					const uuid = itemOf(submitted).uuid as string | undefined;
					if (options.callbackUrl || !uuid) {
						result = submitted;
					} else {
						result = await pollUntilTerminal(
							this,
							`/detect/${uuid}`,
							(options.maxWaitSeconds as number) ?? 120,
						);
					}
				} else if (resource === 'detection' && operation === 'get') {
					const uuid = this.getNodeParameter('uuid', i) as string;
					result = await resembleRequest(this, 'GET', `/detect/${uuid}`);
				} else if (resource === 'detection' && operation === 'ask') {
					const uuid = this.getNodeParameter('uuid', i) as string;
					const query = this.getNodeParameter('query', i) as string;
					const maxWaitSeconds = this.getNodeParameter('askMaxWaitSeconds', i, 120) as number;
					const submitted = await resembleRequest(
						this,
						'POST',
						`/detects/${uuid}/intelligence`,
						{ query },
					);
					const questionUuid = itemOf(submitted).uuid as string | undefined;
					result = questionUuid
						? await pollUntilTerminal(
								this,
								`/detects/${uuid}/intelligence/${questionUuid}`,
								maxWaitSeconds,
							)
						: submitted;
				} else if (resource === 'intelligence' && operation === 'analyze') {
					const url = this.getNodeParameter('url', i) as string;
					const options = this.getNodeParameter('intelligenceOptions', i, {}) as IDataObject;
					const body: IDataObject = { url, json: options.structuredJson !== false };
					if (options.mediaType && options.mediaType !== 'auto') {
						body.media_type = options.mediaType;
					}
					const submitted = await resembleRequest(this, 'POST', '/intelligence', body);
					const submittedItem = itemOf(submitted);
					const status = String(submittedItem.status ?? '').toLowerCase();
					if (submittedItem.uuid && status && !TERMINAL_STATUSES.has(status)) {
						result = await pollUntilTerminal(
							this,
							`/intelligences/${submittedItem.uuid}`,
							(options.maxWaitSeconds as number) ?? 120,
						);
					} else {
						result = submitted;
					}
				} else if (resource === 'watermark' && operation === 'apply') {
					const url = this.getNodeParameter('url', i) as string;
					const options = this.getNodeParameter('watermarkOptions', i, {}) as IDataObject;
					const body: IDataObject = { url };
					if (options.strength != null && options.strength !== '') {
						body.strength = Number(options.strength);
					}
					if (options.customMessage) body.custom_message = options.customMessage;
					result = await resembleRequest(this, 'POST', '/watermark/apply', body, {
						Prefer: 'wait',
					});
					const applied = itemOf(result);
					if (!(applied.watermarked_media || applied.url) && applied.uuid) {
						// The apply result has no `status` field — done means the media URL is present.
						result = await pollUntilTerminal(
							this,
							`/watermark/apply/${applied.uuid}/result`,
							(options.maxWaitSeconds as number) ?? 120,
							(d) => {
								const r = itemOf(d);
								return Boolean(r.watermarked_media || r.url);
							},
						);
					}
				} else if (resource === 'watermark' && operation === 'check') {
					const url = this.getNodeParameter('url', i) as string;
					result = await resembleRequest(this, 'POST', '/watermark/detect', { url }, {
						Prefer: 'wait',
					});
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`Unsupported operation "${resource}:${operation}"`,
						{ itemIndex: i },
					);
				}

				returnData.push({ json: result, pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				throw error;
			}
		}

		return [returnData];
	}
}
