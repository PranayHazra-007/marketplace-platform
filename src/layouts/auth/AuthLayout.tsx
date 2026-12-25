import { ArrowUpRight, ChartNoAxesCombined, Layers3, ShieldCheck, ShoppingBag } from 'lucide-react';
import { Outlet } from 'react-router-dom';
import { Brand } from '@/components/common/Brand';
import { env } from '@/config/env';

export default function AuthLayout() {
  return (
    <main className="auth-layout">
      <div className="auth-main">
        <Brand />
        <div className="auth-form-wrap">
          <Outlet />
        </div>
        <p className="auth-footer">
          <ShieldCheck /> Super Admin access{env.mockApi ? ' · ' + env.workspaceLabel : ''}
        </p>
      </div>
      <aside className="auth-side" aria-label="Marketplace operations">
        <div className="auth-side-inner">
          <div className="auth-side-mark">
            <Layers3 />
          </div>
          <h2>Marketplace operations</h2>
          <p>Oversee sales, sellers, inventory, and day-to-day activity from one workspace.</p>
          <div className="auth-illustration" aria-hidden="true">
            <div className="auth-illustration-head">
              <ChartNoAxesCombined />
              <span>Marketplace overview</span>
              <ArrowUpRight />
            </div>
            <div className="auth-illustration-line">
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
            <div className="auth-illustration-footer">
              <ShoppingBag />
              <span>Sales and order activity</span>
            </div>
          </div>
        </div>
      </aside>
    </main>
  );
}
