function requireRole(role) {
  return (request, response, next) => {
    const sessionMiddleware =
      request.app.locals.sessionMiddlewares[role];

    sessionMiddleware(request, response, (error) => {
      if (error) {
        next(error);
        return;
      }

      if (request.session.role !== role) {
        response.status(401).json({
          success: false,
          message: `A valid ${role} session is required.`,
        });
        return;
      }

      next();
    });
  };
}

module.exports = requireRole;
