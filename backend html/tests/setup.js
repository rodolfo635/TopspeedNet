process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'secret123';
process.env.ADMIN_JWT_SECRET = process.env.ADMIN_JWT_SECRET || 'secret123';

afterEach(() => {
  jest.clearAllMocks();
});
