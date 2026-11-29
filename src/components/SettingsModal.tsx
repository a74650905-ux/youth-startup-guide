import { useEffect, useState } from 'react'
import { normalizeProxyUrl, testProxyUrl } from '../lib/api'

type Props = {
  open: boolean
  /** 지금 적용 중인 프록시 주소(없으면 '') */
  current: string
  /** 빌드에 박혀 있는 기본 주소(.env) */
  envUrl: string
  onClose: () => void
  onApply: (url: string) => void
  onDisable: () => void
}

export function SettingsModal({ open, current, envUrl, onClose, onApply, onDisable }: Props) {
  const [value, setValue] = useState(current || envUrl)
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)

  useEffect(() => {
    if (open) {
      setValue(current || envUrl)
      setResult(null)
      setTesting(false)
    }
  }, [open, current, envUrl])

  if (!open) return null

  const test = async () => {
    setTesting(true)
    setResult(await testProxyUrl(value))
    setTesting(false)
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="modal" role="dialog" aria-modal="true" aria-label="데이터 연결 설정" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-heading">
          <div>
            <span className="source-badge">데이터 연결</span>
            <h2>Cloudflare Workers 주소 넣기</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="닫기">×</button>
        </div>

        <section className="detail-section">
          <p className="settings-help">
            이 앱은 GitHub Pages 의 정적 파일만으로 동작합니다. data.go.kr 공공데이터는 인증키가 필요하고 브라우저에서
            직접 부를 수 없어서, 키를 숨긴 <strong>Cloudflare Workers 프록시</strong>를 거쳐 받아옵니다.
          </p>
          <label className="settings-field">
            <span>Worker 주소</span>
            <input
              type="url"
              inputMode="url"
              placeholder="https://youth-startup-proxy.<계정>.workers.dev"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              spellCheck={false}
            />
          </label>
          {envUrl && (
            <p className="settings-note">
              빌드 기본값: <code>{envUrl}</code> — 비워 두면 위 주소 대신 이 값을 씁니다.
            </p>
          )}
          <p className="settings-note">
            주소를 비우고 저장하면 실시간 연동을 끄고 저장된 스냅숏 데이터로만 보여 줍니다.
          </p>
          {result && <p className={result.ok ? 'settings-result ok' : 'settings-result error'}>{result.message}</p>}
        </section>

        <div className="settings-actions">
          <button className="outline-button" onClick={test} disabled={testing}>
            {testing ? '확인 중…' : '연결 확인'}
          </button>
          <button className="outline-button" onClick={() => { onDisable(); onClose() }}>
            실시간 끄기
          </button>
          <button className="primary-button" onClick={() => { onApply(value); onClose() }}>
            저장하고 다시 불러오기
          </button>
        </div>
        <p className="settings-foot">주소는 이 브라우저에만 저장됩니다. 인증키는 Worker 시크릿에만 있고 앱에는 없습니다.</p>
        {normalizeProxyUrl(value) && !/^https?:\/\//.test(normalizeProxyUrl(value)) && <p className="settings-result error">주소는 https:// 로 시작해야 합니다.</p>}
      </section>
    </div>
  )
}
