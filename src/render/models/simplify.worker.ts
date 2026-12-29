/** Eigener Thread für die Detailstufen, damit das laufende Spiel beim Nachladen nicht stockt. */
import { simplify, type SimplifyJob } from './simplify';

const port = self as unknown as { onmessage: (e: MessageEvent<{ id: number; job: SimplifyJob }>) => void; postMessage(m: unknown, transfer?: Transferable[]): void };
port.onmessage = ({ data: { id, job } }) => {
  simplify(job).then(
    (result) => port.postMessage({ id, result }, [result.index.buffer]),
    (error: unknown) => port.postMessage({ id, error: String(error) }),
  );
};
