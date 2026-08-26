import { useEffect, useRef } from "react";
import { useLocation, useOutlet } from "react-router-dom";
import gsap from "gsap";
import { useThemeStore } from "../store/useThemeStore";

export default function RootLayout() {
	const location = useLocation();
	const outlet = useOutlet();
	const pageRef = useRef(null);
	const initTheme = useThemeStore((state) => state.initTheme);

	useEffect(() => {
		initTheme();
	}, [initTheme]);

	useEffect(() => {
		if (pageRef.current) {
			gsap.fromTo(
				pageRef.current,
				{
					opacity: 0,
				},
				{
					opacity: 1,
					duration: 0.35,
					ease: "power2.out",
					clearProps: "all",
				},
			);
		}
	}, [location.pathname]);

	return (
		<div
			ref={pageRef}
			key={location.pathname}
			className="min-h-screen w-full overflow-x-hidden flex flex-col bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 transition-colors duration-300"
		>
			{outlet}
		</div>
	);
}
