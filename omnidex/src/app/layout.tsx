import type { Metadata } from "next";
import "./globals.css";
export const metadata:Metadata={title:"OMNIDEX — L’encyclopédie à collectionner",description:"Explore, collectionne et découvre le monde carte après carte."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="fr"><body>{children}</body></html>}