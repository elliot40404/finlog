import Conf from 'conf';

interface ConfigSchema {
  api_url: string;
  auth_token?: string;
}

const config = new Conf<ConfigSchema>({
  projectName: 'finlog',
  defaults: {
    api_url: 'http://localhost:8787',
  },
});

export const getApiUrl = () => {
  return process.env.FINLOG_API_URL || config.get('api_url');
};

export const isInitialized = () => {
  return !!config.get('api_url');
};

export const setApiUrl = (url: string) => {
  config.set('api_url', url);
};

export const getAuthToken = () => {
  return config.get('auth_token');
};

export const setAuthToken = (token: string) => {
  config.set('auth_token', token);
};

export const clearConfig = () => {
  config.clear();
};
