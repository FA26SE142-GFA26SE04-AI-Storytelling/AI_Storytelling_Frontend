import type { PackageAssessmentWarning } from '@/app/services/parentPackageService';
import { warningReasonVi, warningSourceLabel } from './packageAssessment';

/** Cảnh báo an toàn của AI kèm câu dẫn chứng; dùng chung cho gói từng bé và truyện giao một bé. */
export function AssessmentWarnings({ warnings }: { warnings: PackageAssessmentWarning[] }) {
  if (warnings.length === 0) return null;
  return (
    <ul className="pa-issues fp-warnings">
      {warnings.map((w, idx) => (
        <li className={w.code === 'MODERATION_HARD_BLOCK' ? 'err' : 'warn'} key={`${w.source}-${w.code}-${idx}`}>
          <b>{warningSourceLabel(w.source)}:</b> {warningReasonVi(w)}
          {w.evidence?.length > 0 && (
            <div className="fp-safety">
              <span>Dẫn chứng trong truyện: {w.evidence.map((q) => `“${q}”`).join(' · ')}</span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Ô phụ huynh tự xác nhận đã đọc cảnh báo; chưa tích thì chưa được đi tiếp. */
export function AssessmentAcknowledgement({ kidName, checked, disabled, onChange }: { kidName: string; checked: boolean; disabled: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="fp-ack">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>Tôi đã tự đọc lại truyện và các cảnh báo ở trên, xác nhận phù hợp với {kidName}.</span>
    </label>
  );
}
