import { toast } from "sonner";

export async function copyText(text: string, message = "Kopiert"): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.error("Kopieren hat nicht geklappt");
  }
}
