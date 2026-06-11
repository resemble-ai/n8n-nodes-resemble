import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ResembleApi implements ICredentialType {
	name = 'resembleApi';

	displayName = 'Resemble AI API';

	documentationUrl = 'https://docs.app.resemble.ai/docs/detect';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'Your Resemble AI API key. Find it in the Resemble app under API settings.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://app.resemble.ai/api/v2',
			description: 'Only change this if you were given a dedicated API gateway',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(new RegExp("/+$"), "")}}',
			url: '/detect',
			method: 'GET',
			qs: { page: 1 },
		},
	};
}
