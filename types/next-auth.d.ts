import "next-auth";

declare module "next-auth" {
  interface Session {
    accessToken: string;
    user: {
      name?: string | null;
      email?: string | null;
      image?: string | null;
      isAdmin: boolean;
      /** Equipe do RH — acessa a Área RH (fotos dos funcionários). */
      isRH?: boolean;
    };
  }
}
