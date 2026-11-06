"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Minus, Search, ShoppingBag, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CART_STORAGE_KEY, MAX_CHECKOUT_LINES, checkoutHref, checkoutMoney, readCartItems, type CartItem } from "@/lib/checkout";

const navigation = [
  { href: "/electric-dirt-bikes", label: "E-Motorcycle" },
  { href: "/electric-bikes", label: "E-Bike" },
  { href: "/electric-wheelchairs", label: "E-Wheelchair" },
  { href: "/accessories", label: "Accessories" },
  { href: "/news", label: "News" },
  { href: "/blog", label: "Guides" },
];

export default function SiteNav({ inner = false, active }: { inner?: boolean; active?: string } = {}) {
  const pathname = usePathname();
  const links = inner ? [
    ...navigation.map((item, index) => ({ ...item, label: ["Dirt bikes", "E-bikes", "Power chairs", "Parts", "News", "Guides"][index] })),
    { href: "/contact", label: "Support" },
  ] : navigation;
  const [menuOpen, setMenuOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const cartDialog = useRef<HTMLDialogElement>(null);
  const cartTrigger = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  function openCart() {
    cartTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setMenuOpen(false);
    setCartOpen(true);
  }

  function closeCart() {
    cartDialog.current?.close();
    setCartOpen(false);
    cartTrigger.current?.focus();
  }

  useEffect(() => {
    const syncCart = () => setCart(readCartItems());
    syncCart();
    window.addEventListener("storage", syncCart);
    window.addEventListener("cheerdmoto:add_to_cart", syncCart);
    return () => {
      window.removeEventListener("storage", syncCart);
      window.removeEventListener("cheerdmoto:add_to_cart", syncCart);
    };
  }, []);

  useEffect(() => {
    if (!inner) return;
    window.addEventListener("cheerdmoto:open_cart", openCart);
    return () => window.removeEventListener("cheerdmoto:open_cart", openCart);
  }, [inner]);

  useEffect(() => {
    if (cartOpen && cartDialog.current && !cartDialog.current.open) {
      cartDialog.current.showModal();
      closeButton.current?.focus();
    }
  }, [cartOpen]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  const itemCount = cart.reduce((total, item) => total + Math.max(1, item.quantity || 1), 0);
  const total = cart.reduce((sum, item) => sum + item.price * Math.max(1, item.quantity || 1), 0);

  function removeItem(index: number) {
    const next = cart.filter((_, itemIndex) => itemIndex !== index);
    try { window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(next)); }
    catch { return; }
    setCart(next);
    closeButton.current?.focus();
  }

  return (
    <header className={inner ? "nav-wrap cw-nav" : "nav-wrap"} aria-label="Main navigation">
      <Link className="brand" href="/" onClick={() => setMenuOpen(false)}>
        COWIN
      </Link>
      <nav className="desktop-nav" aria-label="Primary">
        {links.map((item) => <Link href={item.href} key={item.href} aria-current={inner && ((active || pathname) === item.href || pathname.startsWith(`${item.href}/`)) ? "page" : undefined}>{item.label}</Link>)}
      </nav>
      <div className="nav-actions" aria-label="Store actions">
        <Link aria-label="Search" href="/search"><Search size={18} /></Link>
        <button type="button" className="cart-trigger" aria-label={`Open cart, ${itemCount} item${itemCount === 1 ? "" : "s"}`} aria-haspopup="dialog" onClick={openCart}>
          <ShoppingBag size={18} />
          {itemCount ? <span>{itemCount}</span> : null}
        </button>
        <button type="button" className="mobile-menu" aria-expanded={menuOpen} aria-controls="mobile-navigation" aria-label={menuOpen ? "Close menu" : "Open menu"} onClick={() => setMenuOpen((open) => !open)}>
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {menuOpen ? (
        <nav className="mobile-nav-panel" id="mobile-navigation" aria-label="Mobile navigation">
          {links.map((item) => <Link href={item.href} key={item.href} onClick={() => setMenuOpen(false)}>{item.label}</Link>)}
          {!inner ? <Link href="/contact" onClick={() => setMenuOpen(false)}>Contact</Link> : null}
        </nav>
      ) : null}

      {cartOpen ? (
        <dialog ref={cartDialog} className="cart-layer" aria-label="Shopping cart" onCancel={(event) => { event.preventDefault(); closeCart(); }} onClick={(event) => { if (event.target === event.currentTarget) closeCart(); }} onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const controls = event.currentTarget.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]");
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
          if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        }}>
          <aside className="cart-panel">
            <div className="cart-panel-head"><div><span>Your selection</span><strong>Cart</strong></div><button ref={closeButton} type="button" onClick={closeCart} aria-label="Close cart"><X size={20} /></button></div>
            {cart.length ? <div className="cart-items">{cart.map((item, index) => (
              <article key={`${item.productSlug}-${item.variantId}-${index}`}>
                <div><strong>{item.productName}</strong><span>{item.variantLabel || "Standard"} · Qty {item.quantity}</span></div>
                <div><b>{checkoutMoney(item.price * item.quantity)}</b><button type="button" onClick={() => removeItem(index)} aria-label={`Remove ${item.productName}`}><Minus size={15} /></button></div>
              </article>
            ))}</div> : <div className="cart-empty"><strong>Your cart is empty.</strong><span>Add a product from its detail page to keep it here.</span></div>}
            {cart.length ? <div className="cart-total"><span>Estimated product subtotal</span><strong>{checkoutMoney(total)}</strong></div> : null}
            {cart.length > MAX_CHECKOUT_LINES ? <p role="status">Reduce your bag to {MAX_CHECKOUT_LINES} lines before checkout.</p> : <Link className="button primary" href={cart.length ? checkoutHref(cart) : "/electric-dirt-bikes"} onClick={closeCart}>{cart.length ? "Continue to checkout" : "Browse products"}</Link>}
          </aside>
        </dialog>
      ) : null}
    </header>
  );
}
