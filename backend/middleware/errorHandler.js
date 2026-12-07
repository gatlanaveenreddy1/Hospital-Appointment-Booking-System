function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(err, _req, res, _next) {
  console.error('Server error:', err);

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  if (
    err &&
    (err.code === 'SQLITE_CONSTRAINT' ||
      (err.code === 'ERR_SQLITE_ERROR' && String(err.message || '').toLowerCase().includes('constraint')))
  ) {
    return res.status(409).json({ error: 'A database constraint conflict occurred (duplicate or invalid reference).' });
  }

  const status = err.status || 500;
  const message = status >= 500 ? 'Internal server error. Please try again later.' : err.message;
  return res.status(status).json({ error: message });
}

module.exports = {
  notFoundHandler,
  errorHandler
};
