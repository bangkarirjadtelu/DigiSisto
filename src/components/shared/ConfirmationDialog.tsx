import { PrimaryButton, SecondaryButton } from '@/components/ui/Button';

export function ConfirmationDialog({
  title,
  description,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  loading = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="ds-alert-error mt-4">
      <p className="font-semibold text-danger">{title}</p>
      <p className="mt-1 text-xs text-text-muted">{description}</p>
      <div className="mt-3 flex justify-end gap-2">
        <SecondaryButton size="sm" disabled={loading} onClick={onCancel}>
          {cancelLabel}
        </SecondaryButton>
        <PrimaryButton size="sm" loading={loading} onClick={onConfirm}>
          {confirmLabel}
        </PrimaryButton>
      </div>
    </div>
  );
}
