const receivedAtFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "short",
  timeStyle: "short",
  hourCycle: "h23",
});

export function formatReceivedAt(isoString: string): string {
  const date = new Date(isoString);
  return Number.isNaN(date.getTime()) ? "—" : receivedAtFormatter.format(date).replace(", ", " ");
}
