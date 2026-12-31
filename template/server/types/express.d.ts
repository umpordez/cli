import type Context from '../core/context.js';
import type { Role } from '#shared/role.js';
import type { User } from '#shared/user.js';

declare global {
    namespace Express {
        interface Request {
            context: Context;
            user?: User;
            accountId?: string;
            accountRole?: Role;
        }

        namespace MulterS3 {
            interface File extends Multer.File {
                bucket: string;
                key: string;
                acl: string;
                contentType: string;
                contentDisposition: string | null;
                storageClass: string;
                serverSideEncryption: string | null;
                metadata: Record<string, string>;
                location: string;
                etag: string;
            }
        }
    }
}

export {};
