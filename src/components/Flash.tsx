export type FlashType = 'alert' | 'error';

const COLORS = { alert: 'bg-yellow-200', error: 'bg-red-200' };

export default function Flash({
  message,
  type,
}: {
  message: string;
  type: FlashType;
}) {
  return message ? (
    <div
      role="alert"
      className={`fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] left-0 z-30 w-full p-2 font-semibold text-center ${COLORS[type]} text-gray-800`}
    >
      {message}
    </div>
  ) : null;
}
