const { S3Client, PutObjectCommand, GetObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const region = process.env.AWS_REGION || "us-east-1";
const bucketName = process.env.AWS_S3_BUCKET || "flux-task-attachments";

const isConfigured = Boolean(
	process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
);

let s3Client = null;

if (isConfigured) {
	const config = {
		region,
		credentials: {
			accessKeyId: process.env.AWS_ACCESS_KEY_ID,
			secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
		},
	};

	// Support custom endpoint (Cloudflare R2, MinIO, LocalStack)
	if (process.env.AWS_ENDPOINT_URL_S3 || process.env.S3_ENDPOINT) {
		config.endpoint = process.env.AWS_ENDPOINT_URL_S3 || process.env.S3_ENDPOINT;
		config.forcePathStyle = true;
	}

	s3Client = new S3Client(config);
}

/**
 * Generate a presigned PUT URL for direct client-to-S3 upload
 */
const generatePresignedUploadUrl = async ({ key, contentType, expiresIn = 300 }) => {
	if (!s3Client) {
		// Mock presigned upload URL for local dev without AWS credentials
		return {
			uploadUrl: `/api/tasks/mock-upload?key=${encodeURIComponent(key)}`,
			fileUrl: `https://${bucketName}.s3.${region}.amazonaws.com/${key}`,
			isMock: true,
		};
	}

	const command = new PutObjectCommand({
		Bucket: bucketName,
		Key: key,
		ContentType: contentType || "application/octet-stream",
	});

	const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn });
	const fileUrl = `https://${bucketName}.s3.${region}.amazonaws.com/${key}`;

	return { uploadUrl, fileUrl, isMock: false };
};

/**
 * Generate a presigned GET URL for secure temporary file access
 */
const generatePresignedDownloadUrl = async ({ key, expiresIn = 3600 }) => {
	if (!s3Client) {
		return {
			downloadUrl: `https://${bucketName}.s3.${region}.amazonaws.com/${key}`,
			isMock: true,
		};
	}

	const command = new GetObjectCommand({
		Bucket: bucketName,
		Key: key,
	});

	const downloadUrl = await getSignedUrl(s3Client, command, { expiresIn });
	return { downloadUrl, isMock: false };
};

module.exports = {
	s3Client,
	bucketName,
	isConfigured,
	generatePresignedUploadUrl,
	generatePresignedDownloadUrl,
};
