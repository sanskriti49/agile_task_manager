import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import Welcome from "./Welcome";
import { Pile, Resume } from "./AuthScenes";
import { api } from "../lib/api";
import { readDraft } from "../lib/draft";
import { useTitle } from "../lib/hooks";
import { useAuthStore } from "../store/useAuthStore";

const GOOGLE_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const SLOW_MS = 5000;

function Input({ label, hint, action, ...props }) {
	return (
		<div>
			<label htmlFor={props.name} className="mb-1.5 block font-semibold">
				{label}
			</label>
			<div className="flex h-12 items-center rounded-lg border-2 border-coal/25 focus-within:border-coal">
				<input
					id={props.name}
					required
					aria-describedby={hint ? `${props.name}-hint` : undefined}
					{...props}
					className="h-full min-w-0 flex-1 rounded-lg bg-transparent px-3 text-base"
				/>
				{action}
			</div>
			{hint && (
				<p id={`${props.name}-hint`} className="mt-1 text-[13px] text-faint">
					{hint}
				</p>
			)}
		</div>
	);
}

export default function AuthPage({ mode }) {
	const signingUp = mode === "signup";
	useTitle(signingUp ? "Create an account" : "Sign in");
	const { state } = useLocation();
	const { token, setAuth } = useAuthStore();
	const [form, setForm] = useState({ name: "", email: "", password: "" });
	const [draft] = useState(() => (state?.keep ? readDraft() : []));
	const [visible, setVisible] = useState(false);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [slow, setSlow] = useState(false);

	useEffect(() => {
		if (!busy) return;
		const timer = setTimeout(() => setSlow(true), SLOW_MS);
		return () => {
			clearTimeout(timer);
			setSlow(false);
		};
	}, [busy]);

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
		name,
		value: form[name],
		onChange: (e) => setForm({ ...form, [name]: e.target.value }),
	});
	const step = /\S+@\S+\.\S+/.test(form.email) ? (form.password ? 2 : 1) : 0;
	const note = state?.project
		? `You'll join ${state.project} next.`
		: draft.length > 0 && (draft.length > 1 ? `Your ${draft.length} tasks are coming with you.` : "Your task is coming with you.");

	return (
		<Welcome
			title={signingUp ? "Who's doing it?" : "Where were we?"}
			note={note}
			scene={signingUp ? <Pile issues={draft} name={form.name} /> : <Resume step={step} />}
		>
			<h2 className="mb-5 text-xl font-bold tracking-tight">{signingUp ? "Create your account" : "Sign in"}</h2>
			<form
				className="space-y-4"
				onSubmit={(e) => {
					e.preventDefault();
					const { name, email, password } = form;
					send(signingUp ? "/auth/signup" : "/auth/login", signingUp ? { name, email, password } : { email, password });
				}}
			>
				{signingUp && <Input label="Name" {...field("name")} autoFocus autoComplete="name" maxLength={100} />}
				<Input key={mode} label="Email" {...field("email")} type="email" autoFocus={!signingUp} autoComplete="email" />
				<Input
					label="Password"
					{...field("password")}
					type={visible ? "text" : "password"}
					hint={signingUp ? "At least 8 characters" : undefined}
					minLength={signingUp ? 8 : undefined}
					autoComplete={signingUp ? "new-password" : "current-password"}
					action={
						<button
							type="button"
							aria-label="Show password"
							aria-pressed={visible}
							onClick={() => setVisible(!visible)}
							className="grid h-full w-12 place-items-center rounded-lg text-faint hover:text-ink"
						>
							{visible ? <EyeOff size={18} /> : <Eye size={18} />}
						</button>
					}
				/>
				{error && (
					<p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-danger">
						{error}
					</p>
				)}
				<button
					type="submit"
					disabled={busy}
					className="flex h-13 w-full items-center justify-center gap-2 rounded-lg bg-coal text-lg font-bold text-white hover:bg-black disabled:opacity-60"
				>
					{busy ? "One moment" : signingUp ? "Create account" : "Sign in"} {!busy && <ArrowRight size={20} />}
				</button>
				<p role="status" className="text-center text-mid empty:hidden">
					{slow && "Still trying. The server may be waking up, which can take a minute."}
				</p>
			</form>
			{GOOGLE_ID && (
				<div className="mt-4 flex justify-center">
					<GoogleOAuthProvider clientId={GOOGLE_ID}>
						<GoogleLogin
							width="300"
							text={signingUp ? "signup_with" : "signin_with"}
							onSuccess={({ credential }) => send("/auth/google", { token: credential })}
							onError={() => setError("Google sign-in didn't finish. Try again.")}
						/>
					</GoogleOAuthProvider>
				</div>
			)}
			<p className="mt-5">
				{signingUp ? "Have an account? " : "New here? "}
				<Link to={signingUp ? "/login" : "/signup"} state={state} onClick={() => setError("")} className="font-semibold underline underline-offset-4">
					{signingUp ? "Sign in" : "Create one"}
				</Link>
			</p>
			{signingUp && (
				<p className="mt-2 text-[13px] text-faint">
					By signing up you accept the{" "}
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
		</Welcome>
	);
}
