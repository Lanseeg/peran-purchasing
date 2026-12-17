import "@fontsource-variable/roboto-condensed";
import "@fontsource-variable/manrope";
import "./style.scss";
import "./desktop.scss";
export const metadata = {
  title: "Peran Purchasing",
  description: "Espace de démonstration achats • Purchasing workspace",
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
