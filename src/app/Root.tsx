import { createContext, useState, type Dispatch, type SetStateAction } from "react";
import { Outlet, useLocation } from "react-router";
import { CookieNotice } from "./components/CookieNotice";
import { FeedbackDialog, type FeedbackGame } from "./components/FeedbackDialog";
import { GoogleAnalytics } from "./components/GoogleAnalytics";
import { ScrollToTop } from "./components/ScrollToTop";
import { SiteFooter } from "./components/SiteFooter";
import { RouteMetadata } from "./components/ProductMetadata";

type RouteFeedbackGame = FeedbackGame & { pathname: string };
export type FeedbackOutletContext = Dispatch<SetStateAction<RouteFeedbackGame | undefined>>;
export const CoverViewContext = createContext<[boolean, Dispatch<SetStateAction<boolean>>]>([false, () => {}]);

export function Root() {
  const { pathname } = useLocation();
  const [feedbackGame, setFeedbackGame] = useState<RouteFeedbackGame>();
  const coverView = useState(false);
  const currentGame = feedbackGame?.pathname === pathname ? feedbackGame : undefined;

  return (
    <CoverViewContext.Provider value={coverView}>
      <GoogleAnalytics />
      <RouteMetadata />
      <ScrollToTop />
      <Outlet context={setFeedbackGame} />
      <SiteFooter />
      <CookieNotice />
      <FeedbackDialog key={pathname} game={currentGame} />
    </CoverViewContext.Provider>
  );
}
