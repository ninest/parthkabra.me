// Flock (https://github.com/ninest/flock): the site's analytics (components/flock.astro) and the
// subscribe form (components/subscribe-form-script.astro). The key is a public, client-side one, and
// only production builds have it: the Project has no dev Environment, and production refuses
// Events and Submissions from any host but parthkabra.me.
export const flockOrigin = "https://emotionalsupport.misc.page";
export const flockKey: string | null = import.meta.env.PROD ? "pk_production_ZL2bDhs2q5XhoOYPE6guNm6Y" : null;
