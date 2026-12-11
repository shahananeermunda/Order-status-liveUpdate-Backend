function notFound(request, response, next) {
  const error = new Error('The requested API endpoint does not exist.');
  error.status = 404;
  next(error);
}

function errorHandler(error, request, response, next) {
  if (response.headersSent) {
    next(error);
    return;
  }

  const isApiRequest =
    request.path === '/api' || request.path.startsWith('/api/');
  if (!isApiRequest) {
    response.status(error.status || 500).send('Something went wrong.');
    return;
  }

  let status = error.status || 500;
  let message = error.message || 'An unexpected error occurred.';

  if (error instanceof SyntaxError && Object.prototype.hasOwnProperty.call(error, 'body')) {
    status = 400;
    message = 'The request body contains invalid JSON.';
  } else if (status >= 500) {
    message = 'An unexpected server error occurred.';
  }

  response.status(status).json({ success: false, message });
}

module.exports = { notFound, errorHandler };
