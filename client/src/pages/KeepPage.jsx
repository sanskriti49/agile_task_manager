import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { claimDraft } from "../lib/draft";
import { keys, queryClient } from "../lib/queries";
import { Failed } from "../ui/controls";
import { useAuthStore } from "../store/useAuthStore";

/** Where signing up from the homepage lands: moves the board made there into the account. */
export default function KeepPage() {
	const navigate = useNavigate();
	const { token, user } = useAuthStore();
	const email = user?.email;
	const [error, setError] = useState(null);

	const claim = useCallback(
		() =>
			claimDraft(email).then(
				(id) => {
					queryClient.invalidateQueries({ queryKey: keys.projects });
					navigate(id ? `/p/${id}/board` : "/my-issues", { replace: true });
				},
				setError,
			),
		[navigate, email],
	);
	useEffect(() => {
		if (token) claim();
	}, [token, claim]);

	if (!token) return <Navigate to="/signup" replace state={{ keep: true }} />;
	if (error) {
		return (
			<Failed
				error={error}
				retry={() => {
					setError(null);
					claim();
				}}
			/>
		);
	}
	return (
		<p role="status" className="grid min-h-dvh place-items-center text-mid">
			Setting up your board
		</p>
	);
}
