import { indexedSearchRequest } from "@/server/search/route-handler";
export async function POST(request: Request) { return indexedSearchRequest(request, "company"); }
