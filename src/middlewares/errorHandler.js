// Express requires four middleware parameters.
const errorHandler = (err, req, res, next) => {
  const candidate = err.status || err.statusCode;
  const status = Number.isInteger(candidate) && candidate >= 400 && candidate < 600 ? candidate : 500;
  const message = status < 500 && err.expose ? err.message : 'Something went wrong';
  res.status(status).json({ status, message, data: message });
};

export { errorHandler };
