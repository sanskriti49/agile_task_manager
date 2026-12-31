/** An error whose message is safe to show to the caller. */
class HttpError extends Error {
	constructor(status, message) {
		super(message);
		this.statusCode = status;
	}
}

module.exports = { HttpError };
