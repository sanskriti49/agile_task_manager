const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");
const s3 = require("../config/s3");
const { HttpError } = require("../utils/httpError");

/**
 * Attachment storage. S3 when it is configured; otherwise files are kept on
 * disk, behind short-lived signed links with the same shape as S3's, so the
 * browser follows one code path either way.
 */
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "../uploads"));

const sign = (payload, expiresIn) => jwt.sign(payload, process.env.JWT_SECRET, { expiresIn });

const verify = (token, purpose) => {
	try {
		const payload = jwt.verify(token, process.env.JWT_SECRET);
		if (payload.purpose === purpose) return payload;
	} catch {
		// fall through
	}
	throw new HttpError(403, "This file link has expired");
};

const localPath = (key) => {
	const file = path.resolve(UPLOAD_DIR, key);
	if (!file.startsWith(UPLOAD_DIR + path.sep)) throw new HttpError(400, "Invalid file");
	return file;
};

// Only types a browser cannot run script from may open in place. An uploaded
// HTML or SVG file must download instead.
const INLINE = /^(image\/(png|jpe?g|gif|webp|avif)|application\/pdf)$/;
const disposition = (name, mime) =>
	`${INLINE.test(mime) ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name)}`;

const uploadUrl = (key, contentType) =>
	s3.isConfigured
		? s3.presignUpload(key, contentType)
		: `/api/files?token=${sign({ purpose: "upload", key }, "10m")}`;

const downloadUrl = ({ file_key: key, file_name: name, mime_type: mime }) =>
	s3.isConfigured
		? s3.presignDownload(key, disposition(name, mime))
		: `/api/files?token=${sign({ purpose: "download", key, name, mime }, "5m")}`;

const saveLocal = async (token, body) => {
	const { key } = verify(token, "upload");
	const file = localPath(key);
	await fs.promises.mkdir(path.dirname(file), { recursive: true });
	await fs.promises.writeFile(file, body);
};

const openLocal = (token) => {
	const { key, name, mime } = verify(token, "download");
	const file = localPath(key);
	if (!fs.existsSync(file)) throw new HttpError(404, "This file is no longer available");
	return { file, mime, disposition: disposition(name, mime) };
};

const existsLocal = (key) => s3.isConfigured || fs.existsSync(localPath(key));

const remove = (key) => (s3.isConfigured ? s3.deleteObject(key) : fs.promises.rm(localPath(key), { force: true }));

module.exports = {
	MAX_FILE_BYTES,
	uploadUrl,
	downloadUrl,
	objectUrl: s3.objectUrl,
	saveLocal,
	openLocal,
	existsLocal,
	remove,
};
