import { redirect } from "next/navigation";

/** Menu lama; spesifikasi unit dikelola di Product Management > Specifications & Media. */
export default function UnitTypesRedirect() {
  redirect("/specifications");
}
