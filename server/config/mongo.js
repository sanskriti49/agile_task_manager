const mongoose = require("mongoose");

// Without this, every write made while MongoDB is down waits ten seconds before
// failing, and the request that made it waits too.
mongoose.set("bufferCommands", false);

const isMongoReady = () => mongoose.connection.readyState === 1;

const connectMongo = async () => {
	if (!process.env.MONGO_URI) {
		console.log("MONGO_URI not set: activity history will be stored in PostgreSQL.");
		return;
	}
	try {
		await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 3000 });
		console.log("MongoDB connected");
	} catch (err) {
		console.warn("MongoDB unavailable, storing activity history in PostgreSQL:", err.message);
	}
};

module.exports = connectMongo;
module.exports.isMongoReady = isMongoReady;
