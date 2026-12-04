import { iconImage } from "@/components/iconImage";

export async function GET(_req, { params }) {
  const { size } = await params;
  const s = Math.min(Math.max(parseInt(size, 10) || 192, 48), 1024);
  return iconImage(s);
}