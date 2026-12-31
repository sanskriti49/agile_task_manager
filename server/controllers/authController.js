const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const { pool } = require("../config/db");
const { HttpError } = require("../utils/httpError");

const googleClient = new OAuth2Client();

const generateToken = (userId, email) => {
	return jwt.sign({ userId, email }, process.env.JWT_SECRET, {
		expiresIn: "7d",
	});
};

/** The only user fields that ever leave the server. */
const publicUser = ({ id, name, email, avatar_url }) => ({ id, name, email, avatar_url });

const session = (user) => ({ token: generateToken(user.id, user.email), user: publicUser(user) });

exports.googleAuth = async (req, res) => {
	// With no audience set, the library would accept a Google token issued to any
	// other app.
	if (!process.env.GOOGLE_CLIENT_ID) {
		throw new HttpError(503, "Google sign-in is not configured on this server");
	}
	const ticket = await googleClient
		.verifyIdToken({ idToken: req.body.token, audience: process.env.GOOGLE_CLIENT_ID })
		.catch(() => {
			throw new HttpError(401, "Google sign-in could not be verified. Please try again.");
		});

	const { sub: googleId, email, email_verified, name, picture } = ticket.getPayload();
	if (!email_verified) throw new HttpError(401, "Verify your email address with Google first");
	const cleanEmail = email.toLowerCase().trim();

	let userResult = await pool.query(
		"SELECT * FROM public.users WHERE email = $1",
		[cleanEmail],
	);
	let user = userResult.rows[0];

	if (!user) {
		const newUser = await pool.query(
			`INSERT INTO public.users (name, email, google_id, avatar_url) 
             VALUES ($1, $2, $3, $4) RETURNING id, name, email, avatar_url`,
			[(name || cleanEmail.split("@")[0]).trim().slice(0, 100), cleanEmail, googleId, picture],
		);
		user = newUser.rows[0];
	} else if (!user.google_id) {
		const updatedUser = await pool.query(
			`UPDATE public.users SET google_id = $1, avatar_url = COALESCE(avatar_url, $2) 
             WHERE id = $3 RETURNING id, name, email, avatar_url`,
			[googleId, picture, user.id],
		);
		user = updatedUser.rows[0];
	}

	res.json(session(user));
};

exports.signup = async (req, res) => {
	const { name, email, password } = req.body;
	const { rows } = await pool.query(
		`INSERT INTO public.users (name, email, password) VALUES ($1, $2, $3)
		 ON CONFLICT (email) DO NOTHING RETURNING *`,
		[name, email, await bcrypt.hash(password, 10)],
	);
	if (!rows[0]) throw new HttpError(409, "An account with this email already exists");
	res.status(201).json(session(rows[0]));
};

exports.login = async (req, res) => {
	const { email, password } = req.body;
	const { rows } = await pool.query("SELECT * FROM public.users WHERE email = $1", [email]);
	const user = rows[0];
	if (user && !user.password) {
		throw new HttpError(400, "This account uses Google. Choose Continue with Google instead.");
	}
	if (!user || !(await bcrypt.compare(password, user.password))) {
		throw new HttpError(401, "That email and password do not match");
	}
	res.json(session(user));
};

exports.me = async (req, res) => {
	const { rows } = await pool.query("SELECT * FROM public.users WHERE id = $1", [req.user.userId]);
	if (!rows[0]) throw new HttpError(401, "Please sign in");
	res.json(publicUser(rows[0]));
};

exports.updateMe = async (req, res) => {
	const { rows } = await pool.query("UPDATE public.users SET name = $1 WHERE id = $2 RETURNING *", [
		req.body.name,
		req.user.userId,
	]);
	res.json(publicUser(rows[0]));
};
