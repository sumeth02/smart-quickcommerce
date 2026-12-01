// Express 4 does not catch errors thrown by async handlers: this forwards them to next().
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
