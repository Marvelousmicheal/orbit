export interface RelayerOptions {
  secret: string;
  rpcUrl: string;
  networkPassphrase: string;
  orbitContractId: string;
  accountWasmHash: string;
}

export interface Relayer {
  relay(body: unknown): Promise<{ status: number; json: Record<string, unknown> }>;
  middleware(req: unknown, res: unknown, next?: () => void): void;
  sponsor: string;
}

export function createRelayer(options: RelayerOptions): Relayer;
