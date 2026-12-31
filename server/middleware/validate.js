const { HttpError } = require("../utils/httpError");

/** Parse and replace req.body with the validated value; 400 on the first problem. */
const validate = (schema) => (req, res, next) => {
	const result = schema.safeParse(req.body ?? {});
	if (!result.success) {
		const issue = result.error.issues[0];
		const field = issue.path.join(".");
		return next(new HttpError(400, field ? `${field}: ${issue.message}` : issue.message));
	}
	req.body = result.data;
	next();
};

module.exports = { validate };
