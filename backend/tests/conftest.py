import os


os.environ["APP_ENV"] = "development"
os.environ["DATABASE_URL"] = "sqlite+pysqlite:///:memory:"
os.environ["JWT_SECRET"] = "backend-tests-only-secret-not-for-deployment"
os.environ["CORS_ORIGINS"] = "http://localhost:4200"
