export interface AuthorizedOriginOption {
  label: string;
  description: string;
  hostname: string;
  url: string;
}

const IPV4_REGEX = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;

/**
 * Matches Firebase Auth handler's `ph(authorizedDomains, url)` hostname check:
 * - IPv4 entries require exact equality
 * - Domain entries match exact domain or any subdomain (`*.domain`)
 */
export function isHostnameAuthorized(
  hostname: string,
  authorizedDomains: string[]
): boolean {
  const normalizedHost = hostname.trim().toLowerCase();
  if (!normalizedHost || authorizedDomains.length === 0) {
    return false;
  }

  for (const rawDomain of authorizedDomains) {
    const domain = rawDomain.trim().toLowerCase();
    if (!domain) continue;

    if (domain.startsWith('chrome-extension://')) {
      continue;
    }

    if (IPV4_REGEX.test(domain)) {
      if (normalizedHost === domain) return true;
      continue;
    }

    if (normalizedHost === domain || normalizedHost.endsWith(`.${domain}`)) {
      return true;
    }
  }

  return false;
}

/**
 * Extracts user-facing Cloud Run / web preview origins from Firebase's authorizedDomains
 * (excluding internal `*.firebaseapp.com` / `*.web.app` hosting defaults unless nothing else exists).
 */
export function pickPreferredAuthorizedOrigins(
  authorizedDomains: string[]
): AuthorizedOriginOption[] {
  const options: AuthorizedOriginOption[] = [];

  for (const raw of authorizedDomains) {
    const domain = raw.trim();
    if (!domain) continue;
    if (domain.endsWith('.firebaseapp.com') || domain.endsWith('.web.app')) {
      continue;
    }

    let label = '已授权访问地址';
    let description = 'Firebase 已自动授权此访问域名，可直接完成 Google 登录';
    if (domain.startsWith('ais-dev-')) {
      label = '开发环境已授权链接 (Dev)';
      description = '适合开发调试与个人使用，已预先完成 Google 登录域名授权';
    } else if (domain.startsWith('ais-pre-')) {
      label = '共享预览已授权链接 (Preview)';
      description = '适合分享给伴侣跨设备共同访问，已预先完成 Google 登录域名授权';
    } else if (domain.startsWith('ais-mob-')) {
      label = '移动端已授权链接 (Mobile)';
      description = '适合手机浏览器打开使用';
    }

    options.push({
      label,
      description,
      hostname: domain,
      url: `https://${domain}`,
    });
  }

  // Put ais-dev first, ais-pre second, ais-mob third
  const rank = (host: string) => {
    if (host.startsWith('ais-dev-')) return 0;
    if (host.startsWith('ais-pre-')) return 1;
    if (host.startsWith('ais-mob-')) return 2;
    return 3;
  };

  return options.sort((a, b) => rank(a.hostname) - rank(b.hostname));
}

export function buildFirebaseAuthorizedDomainsUrl(projectId: string): string {
  return `https://console.firebase.google.com/project/${encodeURIComponent(projectId)}/authentication/settings`;
}

export async function fetchAuthorizedDomains(apiKey: string): Promise<string[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(apiKey)}`,
      { signal: controller.signal }
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as { authorizedDomains?: unknown };
    if (!Array.isArray(data.authorizedDomains)) {
      return [];
    }
    return data.authorizedDomains.filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0
    );
  } finally {
    clearTimeout(timeout);
  }
}

export function mapAuthErrorMessage(
  error: unknown,
  currentHostname: string,
  authorizedDomains: string[] | null
): { message: string; isDomainUnauthorized: boolean } {
  const raw = error instanceof Error ? error.message : String(error);
  const codeMatch = raw.match(/auth\/[a-z0-9-]+/i);
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : codeMatch?.[0] || '';

  const knownUnauthorized =
    Array.isArray(authorizedDomains) &&
    authorizedDomains.length > 0 &&
    !isHostnameAuthorized(currentHostname, authorizedDomains);

  if (code === 'auth/unauthorized-domain' || knownUnauthorized) {
    return {
      isDomainUnauthorized: true,
      message: `当前访问域名「${currentHostname}」尚未加入 Firebase 授权域名列表，因此弹窗会显示 "The requested action is invalid."。请点击下方已授权链接打开本应用，或在 Firebase Console 添加该域名后重试。`,
    };
  }

  if (code === 'auth/popup-closed-by-user') {
    return {
      isDomainUnauthorized: false,
      message:
        '登录弹窗已关闭（部分手机浏览器会拦截跨页弹窗回传）。若刚已完成授权，请等待 1 秒或点击下方「改用跳转登录 / 新标签页打开」。',
    };
  }

  if (code === 'auth/cancelled-popup-request') {
    return {
      isDomainUnauthorized: false,
      message: '检测到重复点击登录弹窗，请重新点击一次按钮即可。',
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      isDomainUnauthorized: false,
      message: '浏览器拦截了登录弹窗，请允许弹出窗口或使用下方备选登录方式。',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      isDomainUnauthorized: false,
      message: '无法连接 Google 身份认证服务器，请检查网络连接后重试。',
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      isDomainUnauthorized: false,
      message: 'Firebase 项目尚未启用 Google 登录方式，请在 Firebase Console 开启。',
    };
  }

  return {
    isDomainUnauthorized: false,
    message: `Google 登录失败（${code || '未知错误'}），请重试。`,
  };
}
