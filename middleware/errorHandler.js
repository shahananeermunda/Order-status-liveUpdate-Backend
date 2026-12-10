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
  } else if (error.name === 'ValidationError') {
    status = 400;
    message = Object.values(error.errors)
      .map((validationError) => validationError.message)
      .join(' ');
  } else if (error.name === 'CastError') {
    status = 400;
    message = 'The request contains an invalid value.';
  } else if (error.code === 11000) {
    status = 409;
    message = 'An order with that order ID already exists.';
  } else if (
    error.name === 'MongooseServerSelectionError' ||
    error.name === 'MongoServerSelectionError' ||
    error.name === 'MongoNetworkError' ||
    (error.name === 'MongooseError' &&
      typeof error.message === 'string' &&
      error.message.includes('buffering timed out'))
  ) {
    status = 503;
    message = 'The database is currently unavailable.';
  } else if (status >= 500) {
    message = 'An unexpected server error occurred.';
  }

  response.status(status).json({ success: false, message });
}

module.exports = { notFound, errorHandler };
