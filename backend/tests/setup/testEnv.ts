process.env.NODE_ENV = 'test';
process.env.PORT = '4000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/kenly_test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long';
process.env.FRONTEND_ORIGIN = 'http://localhost:3000';
process.env.PROXY_SHARED_SECRET = 'test-proxy-shared-secret-minimum-32-chars';
process.env.LOG_LEVEL = 'silent';
