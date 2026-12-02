import { eq } from "drizzle-orm";

import db from "@/db/db";
import users from "@/db/schema/users";
import { publicUserColumns } from "@/db/types";
import { errorMessage } from "@/lib/server/error-message";
import { withPublic } from "@/lib/server/viewer";
import { isUuid } from "@/lib/utils";

export const dynamic = 'force-dynamic';

export const GET = withPublic(async (
  request: Request,
  { params }: { params: Promise<{ userId: string }> }
) => {
  try {
    const { userId } = await params;
    if (!isUuid(userId)) {
      return Response.json({ error: 'User not found' }, { status: 404 });
    }
    const user = await db.query.users.findFirst({
      columns: publicUserColumns,
      where: eq(users.id, userId)
    });

    return Response.json(
      { user: user },
      { status: 200 }
    );

  } catch (error) {
    console.error('Error fetching user:', error);
    return Response.json(
      { 
        error: 'Getting user failed',
        details: errorMessage(error)
      },
      { status: 500 }
    );
  }
});