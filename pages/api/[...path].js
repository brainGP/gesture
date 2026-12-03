import { handleApi } from '../../server.js';

export const config={api:{bodyParser:false,responseLimit:'4mb'},maxDuration:300};
export default async function api(req,res){await handleApi(req,res);}
