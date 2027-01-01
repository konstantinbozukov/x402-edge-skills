/** Patterns we must not write to logs. */
const SENSITIVE =
  /(Bearer\s+[A-Za-z0-9._-]+|invoice_access_token(?:=\S+)?|payment_link(?:=\S+)?|redemption(?:_info)?|access_token(?:=\S+)?|@[^\s]+\.[^\s]+|\+\d{8,}|code=[A-Za-z0-9]+)/gi;

export function safeLogLine(message: string): string {
  return message.replace(SENSITIVE, "[redacted]");
}

export function logInfo(message: string): void {
  console.error(safeLogLine(message));
}