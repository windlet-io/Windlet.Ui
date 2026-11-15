import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	HANKO_API_URL: { schema: (input) => input ?? '' },
	MOCK_MODE: { schema: (input) => input ?? '' },
	WINDLET_API_URL: { schema: (input) => input ?? '' },
	WINDLET_GATEWAY_DOMAIN: { schema: (input) => input ?? '' },
	SITE_URL: { schema: (input) => input ?? '' },
	BEST_ENDPOINT: { schema: (input) => input ?? '' }
});
