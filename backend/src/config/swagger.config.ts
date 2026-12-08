import express, { type Express } from 'express';
import swaggerUiDist from 'swagger-ui-dist';

export function setupSwaggerDocs(app: Express, appName = 'MIVA Express MVC') {
  const openApiSpec = {
    openapi: '3.0.3',
    info: {
      title: `${appName} API`,
      description: `${appName} REST API (Express MVC)`,
      version: '1.0.0',
    },
    servers: [{ url: process.env.APP_PREFIX || '/api' }],
    components: {
      securitySchemes: {
        accessToken: {
          type: 'apiKey',
          in: 'cookie',
          name: 'accessToken',
          description:
            'Đăng nhập qua POST /api/auth/sign-in để lấy cookie tự động',
        },
      },
    },
    paths: {
      '/health': {
        get: {
          summary: 'Health check',
          responses: { '200': { description: 'OK' } },
        },
      },
      '/auth/sign-in': {
        post: {
          summary: 'Sign in',
          responses: { '201': { description: 'Signed in' } },
        },
      },
      '/auth/sign-up': {
        post: {
          summary: 'Register client',
          responses: { '201': { description: 'Registered' } },
        },
      },
      '/auth/sign-up/vendor': {
        post: {
          summary: 'Register vendor',
          responses: { '201': { description: 'Registered vendor' } },
        },
      },
      '/auth/me': {
        get: {
          summary: 'Current user profile',
          responses: { '200': { description: 'OK' } },
        },
      },
      '/categories': {
        get: {
          summary: 'List categories',
          responses: { '200': { description: 'OK' } },
        },
      },
      '/products': {
        get: {
          summary: 'List products',
          responses: { '200': { description: 'OK' } },
        },
      },
    },
  };

  app.get('/docs-json', (_req, res) => {
    res.json(openApiSpec);
  });

  const swaggerAssetsPath: string = String(swaggerUiDist.getAbsoluteFSPath());
  app.use('/docs/assets', express.static(swaggerAssetsPath, { index: false }));

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${appName} API Docs</title>
  <link rel="stylesheet" href="/docs/assets/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="/docs/assets/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function () {
      SwaggerUIBundle({
        url: '/docs-json',
        dom_id: '#swagger-ui',
        withCredentials: true,
        persistAuthorization: true
      });
    };
  </script>
</body>
</html>`;

  app.get('/docs', (_req, res) => {
    res.type('html').status(200).send(html);
  });
}
