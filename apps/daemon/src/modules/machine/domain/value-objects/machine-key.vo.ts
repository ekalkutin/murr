import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  type KeyObject,
} from 'node:crypto';

export class MachineKey {
  private constructor(private readonly privateKey: KeyObject) {}

  public static generate(): MachineKey {
    return new MachineKey(generateKeyPairSync('ed25519').privateKey);
  }

  public static fromPem(pem: string): MachineKey {
    return new MachineKey(createPrivateKey(pem));
  }

  public toPem(): string {
    return this.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  }

  public get publicKey(): string {
    return createPublicKey(this.privateKey)
      .export({ type: 'spki', format: 'der' })
      .toString('base64');
  }

  public sign(text: string): string {
    return sign(null, Buffer.from(text), this.privateKey).toString('base64');
  }
}
