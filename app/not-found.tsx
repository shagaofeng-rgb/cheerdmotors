import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import InnerPage from "@/components/InnerPage";

export default function NotFound() {
  return (
    <InnerPage><main className="cw-wrap cw-not-found">
      <section>
        <p className="cw-kicker">404</p>
        <h1>This page is not available.</h1>
        <p>The address may have changed, or the product or article may no longer be published.</p>
        <div className="cw-inline-links">
          <Link className="cw-button cw-primary" href="/electric-dirt-bikes">Browse products <ArrowRight size={17} /></Link>
          <Link className="cw-button" href="/search">Search the site <Search size={17} /></Link>
        </div>
      </section>
    </main></InnerPage>
  );
}
