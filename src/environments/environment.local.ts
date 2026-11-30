import { AppEnvironment } from './environment.model';

export const environment: AppEnvironment = {
  production: false,
  apiUrl: 'http://localhost:8000',
  mockAuth: false,
  mockData: false,
};

export * from './environment.model';
