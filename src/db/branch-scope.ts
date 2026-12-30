import type {TransactionSql} from "postgres";

// Every descendant belongs to just one immediate child of this parent.
// Its own purchases stay in a separate bucket keyed by the parent itself.
export function branchScope(tx:TransactionSql,org:string,parent:string){
  return tx`with recursive scope(id,bucket) as (
    select id,id from peran.classification_nodes where organization_id=${org} and id::text=${parent}
    union all
    select child.id,case when scope.id::text=${parent} then child.id else scope.bucket end
    from scope join peran.classification_nodes child on child.organization_id=${org} and child.parent_id=scope.id
  ) select id,bucket from scope`;
}
