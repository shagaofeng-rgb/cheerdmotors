export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ error?: string; reset?: string }> }) {
  const query = await searchParams;
  return (
    <main className="admin-login-page">
      <form className="admin-login-card" action="/api/admin/login" method="post">
        <a href="/" className="brand">COWIN</a>
        <h1>后台登录</h1>
        {query.error ? <strong className="admin-login-error" role="alert">{query.error === "rate" ? "尝试次数过多，请稍后再试。" : "登录失败，请检查邮箱和密码。"}</strong> : null}
        {query.reset ? <strong className="admin-login-notice">已收到重置请求。生产环境请通过 Vercel 环境变量重置密码。</strong> : null}
        <label>
          邮箱
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          密码
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        <button className="cw-button cw-primary" type="submit">登录后台</button>
      </form>
    </main>
  );
}
