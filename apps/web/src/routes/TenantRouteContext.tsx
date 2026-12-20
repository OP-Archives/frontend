import { normalizeCdnBase } from '@op/core';
import { useTenant } from '@op/core/react';
import { useLocation } from 'react-router-dom';
import { TenantContext } from '@/contexts/TenantContext';

export function TenantRouteContext({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const isTenantRoute = location.pathname.split('/')[1] !== undefined && location.pathname.split('/')[1] !== '';
  const currentTenant = isTenantRoute ? location.pathname.split('/')[1] : '';
  const isPlayerRoute = /^\/[^/]+\/(youtube|vods|cdn|manual|games)\/[^/]+$/.test(location.pathname);

  const { data: currentTenantData, isLoading, isError } = useTenant(currentTenant);

  const cdnEnabled = currentTenantData?.cdn?.enabled ?? false;
  const rawCdnUrl = currentTenantData?.cdn?.baseUrl ?? '';
  const cdnBaseUrl = normalizeCdnBase(rawCdnUrl);

  const isListRoute = /^\/[^/]+\/(vods|games|library)(\/)?$/.test(location.pathname);
  const isPlayerRouteInTenant = isPlayerRoute && isTenantRoute;
  const routeKey = isPlayerRouteInTenant ? 'player' : isListRoute ? 'list' : 'tenant';

  return (
    <TenantContext.Provider
      value={{ tenant: currentTenantData ?? null, cdnEnabled, cdnBaseUrl, isLoading, isTenantNotFound: isError }}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div key={routeKey} className="flex min-h-0 flex-1 flex-col">
          <div className="flex h-full min-h-0 flex-1 flex-col">{children}</div>
        </div>
      </div>
    </TenantContext.Provider>
  );
}
