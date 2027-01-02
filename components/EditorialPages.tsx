import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import type { ContentPost, PublicPostSummary } from "@/lib/backendStore";
import { contentFallbackImage, markdownToBlocks, postPath } from "@/lib/content";
import type { SiteProduct } from "@/lib/site";
import InnerPage, { Breadcrumbs, PageIntro } from "@/components/InnerPage";
import ContentImage from "@/components/ContentImage";
import PublicPagination from "@/components/PublicPagination";
import StoreProductCard from "@/components/StoreProductCard";

const editorial = {
  news: { title: "Mobility news", description: "Electric mobility updates and their original sources.", section: "Latest updates", featured: "Featured story", empty: "No published news yet" },
  blog: { title: "Buying guides", description: "Compare models, evaluate fit and plan ownership.", section: "Explore guides", featured: "Featured guide", empty: "No published guides yet" },
};

export function EditorialIndex({ type, posts, page, totalPages, categories, category }: { type: "news" | "blog"; posts: PublicPostSummary[]; page: number; totalPages: number; categories?: string[]; category?: string }) {
  const copy = editorial[type];
  const path = `/${type}`;
  const featured = type === "blog" && page === 1 ? posts[0] : undefined;
  const entries = featured ? posts.slice(1) : posts;
  return <InnerPage><main className="cw-wrap cw-editorial">
    <Breadcrumbs items={[{ label: copy.title }]} /><PageIntro label="COWIN journal" title={copy.title}><p>{copy.description}</p></PageIntro>
    {categories?.length ? <nav className="cw-filters" aria-label="News categories"><Link href="/news" aria-current={!category ? "page" : undefined}>All</Link>{categories.map((item) => <Link href={`/news?category=${encodeURIComponent(item)}`} aria-current={category === item ? "page" : undefined} key={item}>{item}</Link>)}</nav> : null}
    {featured && <article className="cw-feature-story content-card"><Link href={postPath(featured)}><ContentImage src={featured.coverImage} alt={featured.imageAlt || featured.title} fallback={contentFallbackImage(featured)} eager /></Link><div><p className="cw-kicker">{copy.featured}</p><h2><Link href={postPath(featured)}>{featured.title}</Link></h2><p>{featured.excerpt}</p><Link className="cw-button" href={postPath(featured)}>Read article <ArrowRight size={16} /></Link></div></article>}
    <section className="cw-band"><h2>{copy.section}</h2><div className="cw-grid">{entries.map((post) => <article className="cw-card content-card" key={post.id}><Link href={postPath(post)}><ContentImage src={post.coverImage} fallback={contentFallbackImage(post)} alt={post.imageAlt || post.title} /></Link><div className="cw-card-body"><p className="cw-tag">{post.publishDate} · {post.category}</p><h3><Link href={postPath(post)}>{post.title}</Link></h3><p>{post.excerpt}</p>{type === "news" && (post.sourceName || post.source) ? <small>{post.sourceName || post.source}</small> : null}</div></article>)}</div>{!posts.length && <p>{copy.empty}.</p>}
      <PublicPagination pathname={path} page={page} totalPages={totalPages} query={{ category }} />
    </section>
  </main></InnerPage>;
}

export function EditorialArticle({ post, related, relatedPosts, structuredData }: { post: ContentPost; related: SiteProduct[]; relatedPosts: PublicPostSummary[]; structuredData: ReactNode }) {
  const copy = editorial[post.type];
  const blocks = markdownToBlocks(post.content);
  const headings = blocks.flatMap((block, index) => block.type === "heading" ? [{ title: block.text, id: `section-${index}` }] : []);
  const source = post.sourceUrl || post.canonicalSourceUrl;
  const sourceLink = source && /^https?:\/\//i.test(source) ? source : null;
  const hasSource = post.type === "news" && (sourceLink || post.sourceName || post.source);
  const sectionLinks = <>{hasSource && <a href="#article-source">Source</a>}<a href="#article-body">Article</a>{headings.map(({ title, id }) => <a key={id} href={`#${id}`}>{title}</a>)}{related.length > 0 && <a href="#related-models">Related models</a>}</>;
  return <InnerPage><main className="cw-wrap">
    <Breadcrumbs items={[{ label: copy.title, href: `/${post.type}` }, { label: "Article" }]} />
    <div className="cw-reading-layout"><nav className="cw-toc" aria-label="Article sections"><strong>On this page</strong>{sectionLinks}</nav>
      <article className="cw-reading"><p className="cw-kicker">{post.category}</p><h1>{post.title}</h1><p className="cw-excerpt">{post.excerpt}</p><p className="cw-tag">{post.publishDate} · {post.author}{post.updatedAt.slice(0, 10) !== post.publishDate ? ` · Updated ${post.updatedAt.slice(0, 10)}` : ""}</p>
        <ContentImage className="cw-article-cover" src={post.coverImage} fallback={contentFallbackImage(post)} alt={post.imageAlt || post.title} eager />
        {hasSource && <section className="cw-source" id="article-source"><strong>Original source</strong><p>{[post.sourceName || post.source, post.sourcePublishedAt?.slice(0, 10)].filter(Boolean).join(" · ")}</p>{sourceLink && <a className="cw-text-link" href={sourceLink} target="_blank" rel="noopener noreferrer nofollow">View original source <ExternalLink size={16} /></a>}</section>}
        <details className="cw-toc-mobile"><summary>On this page</summary><nav aria-label="Article sections">{sectionLinks}</nav></details>
        <section className="cw-article-body" id="article-body">{blocks.map((block, index) => block.type === "heading" ? <h2 id={`section-${index}`} key={index}>{block.text}</h2> : <p key={index}>{post.slug === "smart-charger-us-plug-dealer-stock" && block.text.includes("COWIN Smart Fast Charger") ? <>{block.text.split("COWIN Smart Fast Charger")[0]}<Link className="cw-text-link" href="/products/smart-charger">COWIN Smart Fast Charger</Link>{block.text.split("COWIN Smart Fast Charger")[1]}</> : block.text}</p>)}</section>
        {post.geoSummary && <section className="cw-band"><h2>Summary</h2><p>{post.geoSummary}</p></section>}
        {post.faq?.length ? <section className="cw-band"><h2>FAQ</h2>{post.faq.map(({ question, answer }) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</section> : null}
        {post.slug === "utility-ebike-charging-positions-by-depot" && <a style={{display:"inline-flex",alignItems:"center",justifyContent:"center",maxWidth:"100%",minHeight:44,margin:"14px 0",padding:"10px 16px",borderRadius:6,background:"#104866",color:"#fff",fontWeight:600,lineHeight:1.45,textAlign:"center",whiteSpace:"normal",textDecoration:"none"}} href={"/contact?product=xplore&topic=bulk"}>{"Ask about XPLORE fleet pricing"}</a>}
        {post.slug === "step-through-ebike-urban-cargo-quote" && <a style={{display:"inline-flex",alignItems:"center",justifyContent:"center",maxWidth:"100%",minHeight:44,margin:"14px 0",padding:"10px 16px",borderRadius:6,background:"#104866",color:"#fff",fontWeight:600,lineHeight:1.45,textAlign:"center",whiteSpace:"normal",textDecoration:"none"}} href={"/contact?product=xcite&topic=bulk"}>{"Request an XCITE dealer quote"}</a>}
        {post.slug === "xplus-urban-trail-suspension-demo" && <a style={{display:"inline-flex",alignItems:"center",justifyContent:"center",maxWidth:"100%",minHeight:44,margin:"14px 0",padding:"10px 16px",borderRadius:6,background:"#104866",color:"#fff",fontWeight:600,lineHeight:1.45,textAlign:"center",whiteSpace:"normal",textDecoration:"none"}} href={"/contact?product=xplus&topic=bulk"}>{"Ask for an XPLUS sample quote"}</a>}
        {post.slug === "smart-charger-us-plug-dealer-stock" && <a style={{display:"inline-flex",alignItems:"center",justifyContent:"center",maxWidth:"100%",minHeight:44,margin:"14px 0",padding:"10px 16px",borderRadius:6,background:"#104866",color:"#fff",fontWeight:600,lineHeight:1.45,textAlign:"center",whiteSpace:"normal",textDecoration:"none"}} href={"/contact?product=smart-charger&topic=bulk"}>{"Check charger fit for a bulk order"}</a>}
        {post.slug === "x-series-replacement-battery-before-recycling" && <a style={{display:"inline-flex",alignItems:"center",justifyContent:"center",maxWidth:"100%",minHeight:44,margin:"14px 0",padding:"10px 16px",borderRadius:6,background:"#104866",color:"#fff",fontWeight:600,lineHeight:1.45,textAlign:"center",whiteSpace:"normal",textDecoration:"none"}} href={"/contact?product=battery-pack&topic=bulk"}>{"Check X Series battery fitment"}</a>}
        {post.slug === "xplore-utility-ebike-grocery-bag-fit" && <a style={{display:"inline-flex",alignItems:"center",justifyContent:"center",maxWidth:"100%",minHeight:44,margin:"14px 0",padding:"10px 16px",borderRadius:6,background:"#104866",color:"#fff",fontWeight:600,lineHeight:1.45,textAlign:"center",whiteSpace:"normal",textDecoration:"none"}} href={"/contact?product=xplore&topic=bulk"}>{"Ask about an XPLORE sample"}</a>}
        {related.length > 0 && <section className="cw-band" id="related-models"><h2>Related models</h2><div className="cw-grid" data-size={related.length}>{related.map((product) => <StoreProductCard key={product.slug} product={product} />)}</div></section>}
        {relatedPosts.length > 0 && <section className="cw-band"><h2>Continue reading</h2><ul className="cw-reading-links">{relatedPosts.map((item) => <li key={item.id}><Link href={postPath(item)}>{item.title} <ArrowRight size={17} /></Link></li>)}</ul></section>}
        {structuredData}
      </article>
    </div>
  </main></InnerPage>;
}
