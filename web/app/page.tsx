import { Landing } from "@/components/Landing";
import { ACCOUNT_FAMILY_KEY, LAST_ACCOUNT_FAMILY_KEY, TOKEN_KEY } from "@/lib/api";

// People who already have a family open on this phone go straight to Today. This runs in the page
// itself, before the landing page is drawn, so they don't see it flash past.
// - Not when they came back with the Back button: then the landing page stays, so Back still works.
// - Signed in with Google but no family open here: the family they used last (a sign-in that no
//   longer opens it ends on "Let's find your family", which links to My families).
// The landing page itself is always at /welcome.
const OPEN_TODAY = `try{
var n=performance.getEntriesByType("navigation")[0];
if(!n||n.type!=="back_forward"){
var s=localStorage,open=s.getItem(${JSON.stringify(TOKEN_KEY)})||s.getItem(${JSON.stringify(ACCOUNT_FAMILY_KEY)});
var last=s.getItem(${JSON.stringify(LAST_ACCOUNT_FAMILY_KEY)});
if(!open&&last&&Object.keys(s).some(function(k){return /^sb-.+-auth-token$/.test(k)})){s.setItem(${JSON.stringify(ACCOUNT_FAMILY_KEY)},last);open=last}
if(open)location.replace("/today")}}catch(e){}`;

export default function Home() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: OPEN_TODAY }} />
      <Landing />
    </>
  );
}
