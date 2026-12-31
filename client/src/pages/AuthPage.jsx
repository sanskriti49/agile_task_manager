import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import Logo from "../ui/Logo";
import { Button, Field } from "../ui/controls";
import { api } from "../lib/api";
import { readDraft } from "../lib/draft";
import { plural } from "../lib/dates";
import { useTitle } from "../lib/hooks";
import { useAuthStore } from "../store/useAuthStore";

const GOOGLE_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

export default function AuthPage({ mode }) {
	const signingUp = mode === "signup";
	useTitle(signingUp ? "Create an account" : "Sign in");
	const { state } = useLocation();
	const { token, setAuth } = useAuthStore();
	const [form, setForm] = useState({ name: "", email: "", password: "" });
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);

	// Covers both arriving signed in and having just signed in.
	if (token) return <Navigate to={state?.from || (state?.keep ? "/keep" : "/my-issues")} replace />;

	const send = async (path, body) => {
		setBusy(true);
		setError("");
		try {
			const res = await api.post(path, body);
			setAuth(res.user, res.token);
		} catch (err) {
			setError(err.message);
			setBusy(false);
		}
	};
	const field = (name) => ({
		value: form[name],
		onChange: (e) => setForm({ ...form, [name]: e.target.value }),
		required: true,
		className: "field h-10",
	});

	return (
		<div className="mx-auto flex min-h-dvh max-w-sm flex-col px-5 pb-16 pt-6">
			<Link to="/" className="self-start">
				<Logo />
			</Link>
			<main className="my-auto pt-10">
				<h1 className="text-2xl font-bold tracking-tight">{signingUp ? "Create your account" : "Sign in to Flux"}</h1>
				{state?.project && <p className="mt-1 text-mid">You'll join {state.project} next.</p>}
				{state?.keep && readDraft().length > 0 && <p className="mt-1 text-mid">The {plural(readDraft().length, "issue")} you made will be on your first board.</p>}
				<form
					className="mt-6 space-y-4"
					onSubmit={(e) => {
						e.preventDefault();
						const { name, email, password } = form;
						send(signingUp ? "/auth/signup" : "/auth/login", signingUp ? { name, email, password } : { email, password });
					}}
				>
					{signingUp && (
						<Field label="Name">
							<input {...field("name")} autoFocus autoComplete="name" maxLength={100} />
						</Field>
					)}
					<Field label="Email">
						<input {...field("email")} type="email" autoFocus={!signingUp} autoComplete="email" />
					</Field>
					<Field label="Password" hint={signingUp ? "At least 8 characters" : undefined}>
						<input
							{...field("password")}
							type="password"
							minLength={signingUp ? 8 : undefined}
							autoComplete={signingUp ? "new-password" : "current-password"}
						/>
					</Field>
					{error && (
						<p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-danger">
							{error}
						</p>
					)}
					<Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
						{signingUp ? "Create account" : "Sign in"}
					</Button>
				</form>
				{GOOGLE_ID && (
					<div className="mt-4 flex justify-center [color-scheme:light]">
						<GoogleOAuthProvider clientId={GOOGLE_ID}>
							<GoogleLogin
								width="320"
								onSuccess={({ credential }) => send("/auth/google", { token: credential })}
								onError={() => setError("Google sign-in didn't finish. Try again.")}
							/>
						</GoogleOAuthProvider>
					</div>
				)}
				<p className="mt-6 text-mid">
					{signingUp ? "Have an account? " : "New here? "}
					<Link to={signingUp ? "/login" : "/signup"} state={state} className="text-accent underline underline-offset-2">
						{signingUp ? "Sign in" : "Create an account"}
					</Link>
				</p>
				{signingUp && (
					<p className="mt-3 text-[13px] text-faint">
						Creating an account means you accept the{" "}
						<Link to="/terms" className="underline">
							terms
						</Link>{" "}
						and{" "}
						<Link to="/privacy" className="underline">
							privacy policy
						</Link>
						.
					</p>
				)}
			</main>
		</div>
	);
}
