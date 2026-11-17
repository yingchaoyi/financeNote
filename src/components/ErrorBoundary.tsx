import { Component, type ErrorInfo, type ReactNode } from 'react';
import { firebaseConfig } from '../firebase';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || '应用渲染遇到意外错误',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let displayDetail = this.state.errorMessage;
    let quotaUrl: string | null = null;

    try {
      const parsed = JSON.parse(this.state.errorMessage) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && parsed.error) {
        if (parsed.error.includes('Quota exceeded')) {
          displayDetail =
            '云端数据库今日免费读写配额已达上限，将于次日重置。';
          quotaUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;
        } else if (parsed.error.includes('Missing or insufficient permissions')) {
          displayDetail = `云端权限校验未通过 (${parsed.operationType || 'read'} · ${parsed.path || ''})，请确认已使用授权 Google 账号登录。`;
        } else {
          displayDetail = parsed.error;
        }
      }
    } catch {
      // keep raw message
    }

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 max-w-md w-full space-y-4 shadow-xs">
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-slate-900">
              云端账本服务暂时中断
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">{displayDetail}</p>
          </div>
          {quotaUrl && (
            <p className="text-xs text-blue-700 break-all">
              升级控制台：{quotaUrl}
            </p>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
          >
            刷新页面重试
          </button>
        </div>
      </div>
    );
  }
}
