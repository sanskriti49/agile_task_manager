const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const region = process.env.AWS_REGION || "us-east-1";
const bucketName = process.env.AWS_S3_BUCKET;
// Custom endpoints cover Cloudflare R2, MinIO and LocalStack.
const endpoint = process.env.AWS_ENDPOINT_URL_S3 || process.env.S3_ENDPOINT;

// The bucket has to be named: keys alone may be on the machine for something else.
const s3Client =
	bucketName && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
		? new S3Client({
				region,
				credentials: {
					accessKeyId: process.env.AWS_ACCESS_KEY_ID,
					secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
				},
				...(endpoint && { endpoint, forcePathStyle: true }),
			})
		: null;

const objectUrl = (key) =>
	endpoint
		? `${endpoint.replace(/\/+$/, "")}/${bucketName}/${key}`
		: `https://${bucketName}.s3.${region}.amazonaws.com/${key}`;

const presignUpload = (key, contentType) =>
	getSignedUrl(s3Client, new PutObjectCommand({ Bucket: bucketName, Key: key, ContentType: contentType }), {
		expiresIn: 600,
	});

const presignDownload = (key, disposition) =>
	getSignedUrl(
		s3Client,
		new GetObjectCommand({ Bucket: bucketName, Key: key, ResponseContentDisposition: disposition }),
		{ expiresIn: 300 },
	);

const deleteObject = (key) => s3Client.send(new DeleteObjectCommand({ Bucket: bucketName, Key: key }));

module.exports = { isConfigured: Boolean(s3Client), objectUrl, presignUpload, presignDownload, deleteObject };
